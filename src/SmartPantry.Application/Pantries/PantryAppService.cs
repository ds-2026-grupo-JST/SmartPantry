using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using SmartPantry.Products;
using SmartPantry.Warnings;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.Authorization;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Domain.Repositories;

namespace SmartPantry.Pantries;

[Authorize]
public class PantryAppService : ApplicationService, IPantryAppService
{
    private readonly IRepository<Pantry, Guid> _pantryRepository;
    private readonly IRepository<Product, Guid> _productRepository;
    private readonly IRepository<ExpirationWarning, Guid> _warningRepository;

    public PantryAppService(
        IRepository<Pantry, Guid> pantryRepository,
        IRepository<Product, Guid> productRepository,
        IRepository<ExpirationWarning, Guid> warningRepository)
    {
        _pantryRepository = pantryRepository;
        _productRepository = productRepository;
        _warningRepository = warningRepository;
    }

    private Guid GetUserId()
    {
        return CurrentUser.Id
            ?? throw new AbpAuthorizationException();
    }

    public async Task<PagedResultDto<PantryItemDto>> GetListAsync(
        PagedResultRequestDto input)
    {
        var userId = GetUserId();

        var pantries = await _pantryRepository.GetQueryableAsync();
        var products = await _productRepository.GetQueryableAsync();

        var query =
            from pantry in pantries
            where pantry.UserId == userId
            from item in pantry.Items
            join product in products
                on item.ProductId equals product.Id into matches
            from product in matches.DefaultIfEmpty()
            select new PantryItemDto
            {
                Id = item.Id,
                ProductId = item.ProductId,
                ProductName = product == null ? null : product.Name,
                Quantity = item.Quantity,
                Unit = item.Unit,
                ExpirationDate = item.ExpirationDate,
                Status = item.Status
            };

        var totalCount = await AsyncExecuter.CountAsync(query);

        var items = await AsyncExecuter.ToListAsync(
            query.OrderBy(x => x.Id)
                .Skip(input.SkipCount)
                .Take(input.MaxResultCount));

        return new PagedResultDto<PantryItemDto>(
            totalCount, items);
    }

    public async Task<PantryItemDto> GetAsync(Guid id)
    {
        var (_, item) = await GetOwnedItemAsync(id);
        return await MapItemAsync(item);
    }

    public async Task<PantryItemDto> CreateAsync(
        CreatePantryItemDto input)
    {
        var userId = GetUserId();

        await _productRepository.GetAsync(input.ProductId);

        var pantries = await _pantryRepository.GetListAsync(
            p => p.UserId == userId,
            includeDetails: true);

        var pantry = pantries.OrderBy(p => p.Id).FirstOrDefault();
        var isNew = pantry is null;

        pantry ??= new Pantry(
            GuidGenerator.Create(), userId, "Default");

        var item = pantry.AddItem(
            GuidGenerator.Create(),
            input.ProductId,
            input.ExpirationDate,
            input.Quantity,
            input.Unit);

        if (isNew)
        {
            await _pantryRepository.InsertAsync(pantry);
        }
        else
        {
            await _pantryRepository.UpdateAsync(pantry);
        }

        return await MapItemAsync(item);
    }

    public async Task<PantryItemDto> UpdateAsync(
        Guid id, UpdatePantryItemDto input)
    {
        var (pantry, item) = await GetOwnedItemAsync(id);

        item.ChangeQuantityAndUnit(input.Quantity, input.Unit);
        item.ChangeExpirationDate(input.ExpirationDate);

        await _pantryRepository.UpdateAsync(pantry);

        return await MapItemAsync(item);
    }

    public async Task MarkAsConsumedAsync(Guid id)
    {
        var (pantry, item) = await GetOwnedItemAsync(id);

        item.MarkAsConsumed();

        await _pantryRepository.UpdateAsync(pantry);
    }

    public async Task DeleteAsync(Guid id)
    {
        var (pantry, item) = await GetOwnedItemAsync(id);

        var warnings = await _warningRepository.GetListAsync(
            w => w.PantryId == pantry.Id
                && w.PantryItemId == item.Id
                && w.IsActive);

        foreach (var warning in warnings)
        {
            warning.Deactivate();
            await _warningRepository.UpdateAsync(warning);
        }

        pantry.RemoveItem(item.Id);

        await _pantryRepository.UpdateAsync(pantry);
    }

    private async Task<(Pantry Pantry, PantryItem Item)>
        GetOwnedItemAsync(Guid id)
    {
        var userId = GetUserId();

        var pantries = await _pantryRepository.GetListAsync(
            p => p.UserId == userId
                && p.Items.Any(i => i.Id == id),
            includeDetails: true);

        var pantry = pantries.FirstOrDefault();

        if (pantry is null)
        {
            throw new EntityNotFoundException(
                typeof(PantryItem), id);
        }

        var item = pantry.Items.First(i => i.Id == id);

        return (pantry, item);
    }

    private async Task<PantryItemDto> MapItemAsync(PantryItem item)
    {
        var product = await _productRepository.FindAsync(
            item.ProductId);

        return new PantryItemDto
        {
            Id = item.Id,
            ProductId = item.ProductId,
            ProductName = product?.Name,
            Quantity = item.Quantity,
            Unit = item.Unit,
            ExpirationDate = item.ExpirationDate,
            Status = item.Status
        };
    }
}
